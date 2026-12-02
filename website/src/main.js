import { joinBasePath, localizedPath, resolveBasePath } from './lib/basePath.js'
import { releasesPageUrl, resolveReleaseState } from './lib/releaseData.js'
import { siteContent, supportedTargets, targetLabels } from './content/siteContent.js'

const page = document.documentElement.dataset.page || 'root'
const app = document.querySelector('#app')
const basePath = resolveBasePath()

const PAGES = ['home', 'features', 'use-cases', 'download', 'about']
const THEME_KEY = 'arborweft-theme'
const SUN_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>'
const MOON_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>'

function resolvePreferredLocale() {
  return navigator.language && navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en'
}

function resolveRoute(pageKey) {
  if (pageKey === 'root') return { locale: resolvePreferredLocale(), page: 'home', root: true }
  const m = /^(en|zh)(?:-(.+))?$/.exec(pageKey) || []
  const locale = m[1] || resolvePreferredLocale()
  const page = PAGES.includes(m[2]) ? m[2] : 'home'
  return { locale, page, root: false }
}

function pageHref(locale, page, root) {
  if (root && page === 'home') return joinBasePath(basePath, '')
  return localizedPath(basePath, locale, page)
}

function resolveInitialTheme() {
  try {
    const stored = localStorage.getItem(THEME_KEY)
    if (stored === 'light' || stored === 'dark') return stored
  } catch (e) {}
  return 'dark'
}
function applyTheme(theme, content) {
  document.documentElement.dataset.theme = theme

  // 主题化产品媒体：<img data-media-dark data-media-light>
  document.querySelectorAll('img[data-media-dark][data-media-light]').forEach((img) => {
    const next = theme === 'dark' ? img.dataset.mediaDark : img.dataset.mediaLight
    if (next && img.getAttribute('src') !== next) img.setAttribute('src', next)
  })

  const btn = document.querySelector('[data-theme-toggle]')
  if (!btn) return
  // 图标表示“点击后切到的目标”
  btn.innerHTML = theme === 'dark' ? SUN_ICON : MOON_ICON
  btn.setAttribute('aria-label', content?.nav?.themeToggle || 'Toggle theme')
}
function initializeTheme(content) {
  applyTheme(resolveInitialTheme(), content)
  const btn = document.querySelector('[data-theme-toggle]')
  btn?.addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'
    try { localStorage.setItem(THEME_KEY, next) } catch (e) {}
    applyTheme(next, content)
  })
}
function initializeNavToggle() {
  const nav = document.querySelector('.site-nav')
  const toggle = document.querySelector('[data-nav-toggle]')
  if (!nav || !toggle) return
  const close = () => { nav.classList.remove('is-open'); toggle.setAttribute('aria-expanded', 'false') }
  toggle.addEventListener('click', () => {
    const open = nav.classList.toggle('is-open')
    toggle.setAttribute('aria-expanded', String(open))
  })
  nav.querySelectorAll('.site-nav-links a').forEach((a) => a.addEventListener('click', close))
  window.addEventListener('resize', () => { if (window.innerWidth > 900) close() })
}

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
}

function renderLanguageSwitch(route) {
  const links = [
    { key: 'zh', label: '中文', href: localizedPath(basePath, 'zh', route.page) },
    { key: 'en', label: 'English', href: localizedPath(basePath, 'en', route.page) },
  ]

  return `
    <nav class="language-switch" aria-label="Language switch">
      ${links.map((link) => `
        <a href="${link.href}" class="${link.key === route.locale ? 'active' : ''}">${link.label}</a>
      `).join('')}
    </nav>
  `
}

function renderTopbar(route, content) {
  const navLinks = [
    { page: 'home', label: content.nav.home },
    { page: 'features', label: content.nav.features },
    { page: 'use-cases', label: content.nav.useCases },
    { page: 'download', label: content.nav.download },
    { page: 'about', label: content.nav.about },
  ]

  return `
    <header class="site-nav">
      <div class="site-nav-inner">
        <a class="site-brand" href="${pageHref(route.locale, 'home', route.root)}">
          <svg class="brand-mark" width="32" height="32" viewBox="0 0 512 512" role="img" aria-label="Arborweft">
            <rect width="512" height="512" rx="112" fill="#0B0B0C" />
            <rect x="1" y="1" width="510" height="510" rx="111" fill="none" stroke="#26282D" stroke-width="2" />
            <g fill="none" stroke="#3FE0A0" stroke-width="16" stroke-linecap="round" stroke-linejoin="round">
              <path d="M256 128 V196" />
              <path d="M256 196 C256 226 160 222 160 262" />
              <path d="M256 196 C256 226 352 222 352 262" />
              <path d="M160 262 C160 298 112 304 112 362" />
              <path d="M160 262 C160 298 206 296 206 362" />
              <path d="M352 262 C352 298 306 296 306 362" />
              <path d="M352 262 C352 298 400 304 400 362" />
            </g>
            <circle cx="256" cy="196" r="12" fill="#3FE0A0" />
            <circle cx="112" cy="362" r="16" fill="#3FE0A0" />
            <circle cx="206" cy="362" r="16" fill="#3FE0A0" />
            <circle cx="306" cy="362" r="16" fill="#3FE0A0" />
            <circle cx="400" cy="362" r="16" fill="#3FE0A0" />
            <circle cx="160" cy="262" r="18" fill="#3FE0A0" />
            <circle cx="352" cy="262" r="18" fill="#3FE0A0" />
            <circle cx="256" cy="128" r="22" fill="#3FE0A0" />
          </svg>
          <span>Arborweft</span>
        </a>
        <nav class="site-nav-links">
          ${navLinks.map((link) => `
            <a href="${pageHref(route.locale, link.page, route.root)}"${link.page === route.page ? ' aria-current="page"' : ''}>${link.label}</a>
          `).join('')}
        </nav>
        <div class="site-nav-actions">
          <button class="theme-toggle" data-theme-toggle type="button"></button>
          ${renderLanguageSwitch(route)}
          <button class="nav-toggle" data-nav-toggle type="button" aria-expanded="false" aria-label="${content.nav.menu}">☰</button>
        </div>
      </div>
    </header>
  `
}

function renderShell(route, content, body) {
  return `
    ${renderTopbar(route, content)}
    <main class="site-main">
      <div class="site-container">
        ${body}
      </div>
    </main>
    <footer class="site-footer">
      <div class="site-container site-footer-inner">
        <span class="site-footer-copy">© ${new Date().getFullYear()} Arborweft</span>
      </div>
    </footer>
  `
}

function resolveMediaPath(relativePath) {
  return joinBasePath(basePath, relativePath)
}

function initialMediaSrc(media) {
  const dark = resolveMediaPath(media.srcDark || media.src)
  const light = resolveMediaPath(media.srcLight || media.src || media.srcDark)
  return resolveInitialTheme() === 'dark' ? dark : light
}

function renderStoryMedia(media, eager = false, zoom = null) {
  const zoomStyle = zoom ? ` style="transform:scale(${zoom.scale});transform-origin:${zoom.origin}"` : ''

  if (media.mediaType === 'video') {
    return `
      <video
        autoplay
        muted
        loop
        playsinline
        controls
        poster="${resolveMediaPath(media.posterSrc)}"
      >
        <source src="${resolveMediaPath(media.src)}" type="video/webm" />
      </video>
    `
  }

  return `<img src="${initialMediaSrc(media)}" data-media-dark="${resolveMediaPath(media.srcDark || media.src)}" data-media-light="${resolveMediaPath(media.srcLight || media.src || media.srcDark)}" alt="${escapeHtml(media.alt)}" loading="${eager ? 'eager' : 'lazy'}"${zoomStyle} />`
}

const HERO_TREE_LINES = [
  { d: 'M320 75 H120 V108', delay: 0.68, duration: 0.46 },
  { d: 'M320 75 H520 V108', delay: 0.68, duration: 0.46 },
  { d: 'M120 142 V173', delay: 1.14, duration: 0.34 },
  { d: 'M120 173 H65 V204', delay: 1.46, duration: 0.5 },
  { d: 'M120 173 H172 V204', delay: 1.46, duration: 0.5 },
  { d: 'M320 173 H262 V204', delay: 1.46, duration: 0.5 },
  { d: 'M320 173 H346 V204', delay: 1.46, duration: 0.5 },
  { d: 'M520 142 V173', delay: 1.14, duration: 0.34 },
  { d: 'M430 236 V267', delay: 1.96, duration: 0.32 },
  { d: 'M430 267 H376 V298', delay: 2.28, duration: 0.46 },
  { d: 'M430 267 H486 V298', delay: 2.28, duration: 0.46 },
  { d: 'M520 173 H548 V204', delay: 1.46, duration: 0.5 },
]

const HERO_TREE_ACCENT_LINES = [
  { d: 'M320 42 V75', delay: 0.2, duration: 0.5 },
  { d: 'M320 75 V108', delay: 0.68, duration: 0.46 },
  { d: 'M320 142 V173', delay: 1.14, duration: 0.34 },
  { d: 'M320 173 H430 V204', delay: 1.46, duration: 0.5 },
]

const HERO_TREE_NODES = [
  { labelKey: 'root', countKey: 'root', x: 260, y: 8, width: 120, height: 34, fontSize: 12.5, delay: 0.2 },
  { labelKey: 'explore', countKey: 'explore', x: 68, y: 108, width: 104, height: 34, fontSize: 12.5, delay: 1.16 },
  { labelKey: 'domains', countKey: 'domains', x: 268, y: 108, width: 104, height: 34, fontSize: 12.5, delay: 1.2 },
  { labelKey: 'cloud', countKey: 'cloud', x: 464, y: 108, width: 112, height: 34, fontSize: 12.5, delay: 1.24 },
  { labelKey: 'reading', x: 19, y: 204, width: 92, height: 32, fontSize: 11.5, delay: 1.98 },
  { labelKey: 'excerpts', x: 136, y: 204, width: 72, height: 32, fontSize: 11.5, delay: 2.02 },
  { labelKey: 'health', x: 226, y: 204, width: 72, height: 32, fontSize: 11.5, delay: 2.06 },
  { labelKey: 'wealth', x: 310, y: 204, width: 72, height: 32, fontSize: 11.5, delay: 2.1 },
  { labelKey: 'cognition', x: 394, y: 204, width: 72, height: 32, fontSize: 11.5, delay: 2.14, accent: true, haloDelay: 2.24 },
  { labelKey: 'paths', x: 510, y: 204, width: 76, height: 32, fontSize: 11.5, delay: 2.18 },
  { labelKey: 'noteMethod', x: 328, y: 298, width: 96, height: 28, fontSize: 11, delay: 2.76 },
  { labelKey: 'library', x: 440, y: 298, width: 92, height: 28, fontSize: 11, delay: 2.8 },
]

function renderHeroTreeLine(line, accent = false) {
  const className = accent ? 'hero-tree-line hero-tree-line-accent' : 'hero-tree-line'
  return `<path class="${className}" pathLength="1" d="${line.d}" style="animation-delay:${line.delay}s;animation-duration:${line.duration}s" />`
}

function renderHeroTreeNode(node, tree) {
  const label = escapeHtml(tree.labels[node.labelKey])
  const count = node.countKey ? tree.counts[node.countKey] : null
  const centerX = node.x + node.width / 2
  const centerY = node.y + node.height / 2
  const halo = node.accent
    ? `<rect class="hero-tree-halo" x="${node.x - 5}" y="${node.y - 5}" width="${node.width + 10}" height="${node.height + 10}" rx="14" style="animation-delay:${node.haloDelay}s" />`
    : ''

  return `
    ${halo}
    <g class="hero-tree-node${node.accent ? ' is-accent' : ''}" style="animation-delay:${node.delay}s">
      <rect x="${node.x}" y="${node.y}" width="${node.width}" height="${node.height}" rx="9" />
      <text class="hero-tree-label" x="${centerX}" y="${centerY}" text-anchor="middle" dominant-baseline="middle" font-size="${node.fontSize}">${label}</text>
      ${count === null ? '' : `<text class="hero-tree-count" x="${node.x + node.width - 10}" y="${centerY}" text-anchor="end" dominant-baseline="middle" font-size="10">${count}</text>`}
    </g>
  `
}

function renderHeroTree(content) {
  const tree = content.home.tree

  return `
    <section class="hero-visual">
      <figure class="hero-tree-frame">
        <svg class="hero-tree" width="640" height="400" viewBox="0 0 640 400" role="img" aria-label="${escapeHtml(tree.ariaLabel)}">
          <rect class="hero-tree-canvas" width="640" height="400" rx="28" />
          <rect class="hero-tree-border" x="1" y="1" width="638" height="398" rx="27" />
          <g transform="translate(0 34)">
            <g>
              ${HERO_TREE_LINES.map((line) => renderHeroTreeLine(line)).join('')}
            </g>
            <g>
              ${HERO_TREE_ACCENT_LINES.map((line) => renderHeroTreeLine(line, true)).join('')}
            </g>
            ${HERO_TREE_NODES.map((node) => renderHeroTreeNode(node, tree)).join('')}
          </g>
        </svg>
      </figure>
    </section>
  `
}

function renderSectionLead(title, intro) {
  return `
    <div class="section-lead">
      <h3 class="section-title">${title}</h3>
      ${intro ? `<p class="section-intro">${intro}</p>` : ''}
    </div>
  `
}

function renderPageHead(title, intro) {
  return `
    <header class="page-head">
      <h1>${title}</h1>
      ${intro ? `<p class="section-intro">${intro}</p>` : ''}
    </header>
  `
}

function renderHome(content, route) {
  const home = content.home

  return `
    <section id="top" class="hero">
      <div class="hero-copy">
        <div class="eyebrow">${content.alphaBadge}</div>
        <h1>${home.headline}</h1>
        <p class="section-intro">${home.subhead}</p>
        <div class="cta-row">
          <a class="button-link primary" href="${pageHref(route.locale, 'download', route.root)}">${home.primaryCta}</a>
          <a class="button-link secondary" href="${pageHref(route.locale, 'features', route.root)}">${home.secondaryCta}</a>
        </div>
      </div>
      ${renderHeroTree(content)}
    </section>
    <section class="section-stack home-points">
      <div class="section-grid info-grid home-cards">
        ${home.cards.map((card) => `
          <article class="info-card">
            <h4>${card.title}</h4>
            <p>${card.body}</p>
          </article>
        `).join('')}
      </div>
      <p class="footer-note">${home.note}</p>
    </section>
  `
}

function renderDemoPreview(step) {
  return `
    <article class="demo-preview-card" data-demo-slide>
      <div class="demo-slide-copy">
        <div class="story-step-meta">
          <span class="step-index">${step.eyebrow}</span>
          <span class="step-label">${step.mediaLabel}</span>
        </div>
        <h4>${step.title}</h4>
        <p>${step.body}</p>
      </div>
      <div class="demo-slide-media">
        <figure class="media-frame demo-preview-frame">
          ${renderStoryMedia(step, true, step.zoom || null)}
        </figure>
      </div>
    </article>
  `
}

function renderDemoStory(content) {
  const demo = content.features.demo
  const firstStep = content.demoSteps[0]

  return `
    <section
      class="section-stack story-section demo-story"
      data-demo-story
      data-demo-count="${content.demoSteps.length}"
    >
      ${renderSectionLead(demo.title, demo.intro)}
      <div class="demo-story-track" data-demo-track>
        <div class="demo-stage" data-demo-stage>
          <div class="demo-stage-sticky">
            <div class="demo-stage-viewport" data-demo-preview>
              ${renderDemoPreview(firstStep)}
            </div>
            <div class="demo-stage-dots">
              ${content.demoSteps.map((step, index) => `
                <button
                  type="button"
                  class="demo-dot${index === 0 ? ' is-active' : ''}"
                  data-demo-dot
                  data-step-index="${index}"
                  aria-label="${escapeHtml(step.title)}"
                ></button>
              `).join('')}
            </div>
          </div>
        </div>
      </div>
    </section>
  `
}

function renderScenarioStory(content) {
  const useCases = content.useCases
  const steps = content.scenarioSteps || useCases.scenarios || []

  return `
    <section class="section-stack story-section scenario-story" data-scenario-story>
      <div class="scenario-stack">
        ${steps.map((step, index) => `
          <article class="scenario-card" data-scenario-step data-step-index="${index}">
            ${step.kicker ? `<div class="scenario-kicker">${step.kicker}</div>` : ''}
            <h4>${step.title}</h4>
            <p>${step.body}</p>
            ${step.accent ? `<div class="scenario-accent">${step.accent}</div>` : ''}
          </article>
        `).join('')}
      </div>
    </section>
  `
}

function renderFeatures(content) {
  const features = content.features

  return `
    <section class="section-stack">
      ${renderPageHead(features.headline, features.intro)}
      <div class="section-grid principles-grid">
        ${features.sections.map((section) => `
          <article class="info-card principle-card">
            <h4>${section.title}</h4>
            <p>${section.body}</p>
          </article>
        `).join('')}
      </div>
    </section>
    ${renderDemoStory(content)}
  `
}

function renderUseCases(content) {
  const useCases = content.useCases

  return `
    ${renderPageHead(useCases.headline, useCases.intro)}
    ${renderScenarioStory(content)}
    <section class="section-stack audience-section">
      <div class="section-grid audience-grid">
        <article class="info-card audience-card">
          <h3>${useCases.fitTitle}</h3>
          <ul class="list-card">
            ${useCases.fitPoints.map((item, index) => `
              <li><span class="list-index">${index + 1}</span><span>${item}</span></li>
            `).join('')}
          </ul>
        </article>
        <article class="info-card audience-card audience-card-caution">
          <h3>${useCases.nonFitTitle}</h3>
          <ul class="list-card">
            ${useCases.nonFitPoints.map((item, index) => `
              <li><span class="list-index">${index + 1}</span><span>${item}</span></li>
            `).join('')}
          </ul>
        </article>
      </div>
    </section>
  `
}

function renderInfoLists(downloadContent) {
  return `
    <section class="section-stack info-section">
      <div class="section-grid info-grid">
        <article class="info-card">
          <h3>${downloadContent.requirementsTitle}</h3>
          <ul class="list-card">
            ${downloadContent.requirements.map((item, index) => `
              <li><span class="list-index">${index + 1}</span><span>${item}</span></li>
            `).join('')}
          </ul>
        </article>
        <article class="info-card info-card-wide">
          <h3>${downloadContent.installTitle}</h3>
          <ul class="list-card">
            ${downloadContent.installSteps.map((item, index) => `
              <li><span class="list-index">${index + 1}</span><span>${item}</span></li>
            `).join('')}
          </ul>
        </article>
      </div>
    </section>
  `
}

function renderDownload(content) {
  const download = content.download

  return `
    <section class="section-stack sidebar-section">
      ${renderPageHead(download.headline, download.intro)}
      <div class="cta-row" id="primary-download-row">
        <span class="button-link primary disabled" aria-disabled="true">${content.primaryCtaLabel}</span>
      </div>
      <div class="meta-inline">
        <span id="version-pill" class="version-pill">${content.versionPrefix}: --</span>
      </div>
      <div class="downloads-layout">
        <article class="download-card recommended">
          <h3 id="recommended-title">${content.primaryCtaLabel}</h3>
          <p id="recommended-copy">${content.primaryCtaIdle}</p>
          <div class="cta-row" id="recommended-actions">
            <span class="button-link primary disabled" aria-disabled="true">${content.primaryCtaLabel}</span>
          </div>
        </article>
        <article class="download-card">
          <h3>${content.manualLabel}</h3>
          <div id="manual-targets" class="download-grid"></div>
        </article>
      </div>
      <div id="fallback-banner"></div>
    </section>
    ${renderInfoLists(download)}
  `
}

function renderAbout(content, route) {
  const about = content.about

  return `
    <section class="section-stack founder-section">
      ${renderPageHead(about.headline, about.intro)}
      <article class="info-card founder-card">
        ${about.paragraphs.map((paragraph) => `<p>${paragraph}</p>`).join('')}
      </article>
    </section>
    <section class="section-stack principles-section">
      ${renderSectionLead(about.principlesTitle)}
      <div class="section-grid principles-grid">
        ${about.principles.map((principle, index) => `
          <article class="info-card principle-card">
            <span class="principle-index">${String(index + 1).padStart(2, '0')}</span>
            <h4>${principle}</h4>
          </article>
        `).join('')}
      </div>
    </section>
    <div class="cta-row">
      <a class="button-link primary" href="${pageHref(route.locale, 'download', route.root)}">${content.home.primaryCta}</a>
    </div>
  `
}

function renderPageBody(route, content) {
  switch (route.page) {
    case 'features':
      return renderFeatures(content)
    case 'use-cases':
      return renderUseCases(content)
    case 'download':
      return renderDownload(content)
    case 'about':
      return renderAbout(content, route)
    case 'home':
    default:
      return renderHome(content, route)
  }
}

function preloadDemoMedia(steps) {
  for (const step of steps.slice(1)) {
    if (step.mediaType === 'video') {
      const poster = new Image()
      poster.src = resolveMediaPath(step.posterSrc)
      continue
    }

    const image = new Image()
    image.src = initialMediaSrc(step)
  }
}

function setDemoPreview(previewNode, step) {
  previewNode.innerHTML = renderDemoPreview(step)
}

function findActiveIndex(nodes, thresholdRatio = 0.35) {
  const threshold = window.innerHeight * thresholdRatio
  let activeIndex = 0

  nodes.forEach((node, index) => {
    const rect = node.getBoundingClientRect()
    if (rect.top <= threshold) {
      activeIndex = index
    }
  })

  return activeIndex
}

function initializeDemoStory() {
  const section = document.querySelector('[data-demo-story]')
  if (!section) {
    return
  }

  const locale = siteContent[document.documentElement.lang.startsWith('zh') ? 'zh' : 'en']
  const steps = locale.demoSteps
  const trackNode = section.querySelector('[data-demo-track]')
  const previewNode = section.querySelector('[data-demo-preview]')
  const dotNodes = [...section.querySelectorAll('[data-demo-dot]')]
  const totalSteps = steps.length
  let activeIndex = -1
  let ticking = false

  section.style.setProperty('--demo-steps', String(totalSteps))
  preloadDemoMedia(steps)

  const resolveActiveIndex = () => {
    if (!trackNode || totalSteps <= 1) {
      return 0
    }

    const rect = trackNode.getBoundingClientRect()
    const viewportHeight = window.innerHeight
    const scrollableDistance = Math.max(rect.height - viewportHeight, 1)
    const progress = Math.min(Math.max(-rect.top / scrollableDistance, 0), 1)

    return Math.min(totalSteps - 1, Math.round(progress * (totalSteps - 1)))
  }

  const update = () => {
    ticking = false
    const nextIndex = resolveActiveIndex()

    if (nextIndex === activeIndex) {
      return
    }

    activeIndex = nextIndex
    dotNodes.forEach((node, index) => {
      const isActive = index === activeIndex
      node.classList.toggle('is-active', isActive)
      node.setAttribute('aria-current', isActive ? 'true' : 'false')
    })
    setDemoPreview(previewNode, steps[activeIndex])
  }

  const requestUpdate = () => {
    if (ticking) {
      return
    }

    ticking = true
    window.requestAnimationFrame(update)
  }

  section.classList.add('is-enhanced')
  dotNodes.forEach((node) => {
    node.addEventListener('click', () => {
      const index = Number(node.dataset.stepIndex || '0')
      if (!trackNode || totalSteps <= 1) {
        return
      }

      const viewportHeight = window.innerHeight
      const trackRect = trackNode.getBoundingClientRect()
      const trackTop = window.scrollY + trackRect.top
      const scrollableDistance = Math.max(trackNode.offsetHeight - viewportHeight, 0)
      const progress = index / (totalSteps - 1)
      const targetY = trackTop + scrollableDistance * progress

      window.scrollTo({
        top: targetY,
        behavior: 'smooth',
      })
    })
  })
  requestUpdate()
  window.addEventListener('scroll', requestUpdate, { passive: true })
  window.addEventListener('resize', requestUpdate)
}

function initializeScenarioStory() {
  const section = document.querySelector('[data-scenario-story]')
  if (!section) {
    return
  }

  const stepNodes = [...section.querySelectorAll('[data-scenario-step]')]
  let ticking = false

  const update = () => {
    ticking = false
    const activeIndex = findActiveIndex(stepNodes, 0.45)

    stepNodes.forEach((node, index) => {
      const depth = Math.abs(index - activeIndex)
      node.dataset.active = index === activeIndex ? 'true' : 'false'
      node.dataset.depth = String(Math.min(depth, 3))
      node.dataset.position = index < activeIndex ? 'before' : index > activeIndex ? 'after' : 'current'
    })
  }

  const requestUpdate = () => {
    if (ticking) {
      return
    }

    ticking = true
    window.requestAnimationFrame(update)
  }

  section.classList.add('is-enhanced')
  requestUpdate()
  window.addEventListener('scroll', requestUpdate, { passive: true })
  window.addEventListener('resize', requestUpdate)
}

function initializeImageZoom() {
  const lightbox = document.createElement('div')
  lightbox.className = 'image-lightbox'
  lightbox.innerHTML = `
    <div class="image-lightbox-content">
      <button class="image-lightbox-close" aria-label="Close zoom">&times;</button>
      <img src="" alt="" />
    </div>
  `
  document.body.appendChild(lightbox)

  const img = lightbox.querySelector('img')
  const closeBtn = lightbox.querySelector('.image-lightbox-close')

  function open(src, alt) {
    img.src = src
    img.alt = alt
    lightbox.classList.add('is-open')
  }

  function close() {
    lightbox.classList.remove('is-open')
    img.src = ''
  }

  closeBtn.addEventListener('click', close)
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) close()
  })
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && lightbox.classList.contains('is-open')) close()
  })

  document.addEventListener('dblclick', (e) => {
    const target = e.target.closest('.media-frame img')
    if (!target) return
    open(target.src, target.alt || '')
  })
}

function initializeStorytelling() {
  document.documentElement.classList.add('js-ready')
  initializeDemoStory()
  initializeScenarioStory()
}

initializeImageZoom()

function setFallbackState(locale) {
  const content = siteContent[locale]
  const fallbackBanner = document.querySelector('#fallback-banner')
  const primaryDownloadRow = document.querySelector('#primary-download-row')
  const versionPill = document.querySelector('#version-pill')
  const recommendedCopy = document.querySelector('#recommended-copy')
  const recommendedActions = document.querySelector('#recommended-actions')
  const manualTargets = document.querySelector('#manual-targets')

  versionPill.textContent = `${content.versionPrefix}: ${content.unavailableLabel}`
  primaryDownloadRow.innerHTML = `
    <a class="button-link primary" href="${releasesPageUrl()}" target="_blank" rel="noreferrer">${content.fallbackCta}</a>
  `
  recommendedCopy.textContent = content.fallbackBody
  recommendedActions.innerHTML = `
    <a class="button-link primary" href="${releasesPageUrl()}" target="_blank" rel="noreferrer">${content.fallbackCta}</a>
  `
  manualTargets.innerHTML = `
    <div class="download-target">
      <div>
        <strong>GitHub Releases</strong>
        <span>${content.fallbackBody}</span>
      </div>
      <a class="mini-link" href="${releasesPageUrl()}" target="_blank" rel="noreferrer">${content.fallbackCta}</a>
    </div>
  `
  fallbackBanner.innerHTML = `<div class="status-banner"><strong>${content.fallbackTitle}</strong><br />${content.fallbackBody}</div>`
}

function renderManualTargets(locale, metadata, recommendedTarget) {
  const content = siteContent[locale]
  const labels = targetLabels[locale]
  const manualTargets = document.querySelector('#manual-targets')
  manualTargets.innerHTML = supportedTargets.map((target) => {
    const entry = metadata.targets[target]
    const summary = recommendedTarget === target
      ? content.manualRecommended
      : entry.kind === 'installer'
        ? content.manualPrimary
        : content.manualSecondary

    return `
      <div class="download-target">
        <div>
          <strong>${labels[target]}</strong>
          <span>${summary} · ${entry.fileName}</span>
        </div>
        <a class="mini-link" href="${entry.url}">${content.manualCta}</a>
      </div>
    `
  }).join('')
}

async function hydrateReleaseState(locale) {
  const content = siteContent[locale]
  const primaryDownloadRow = document.querySelector('#primary-download-row')
  const versionPill = document.querySelector('#version-pill')
  const recommendedTitle = document.querySelector('#recommended-title')
  const recommendedCopy = document.querySelector('#recommended-copy')
  const recommendedActions = document.querySelector('#recommended-actions')

  const state = await resolveReleaseState()

  if (state.kind !== 'ready') {
    setFallbackState(locale)
    return
  }

  const metadata = state.metadata
  const recommendedTarget = state.recommendedTarget
  const labels = targetLabels[locale]
  const recommendedEntry = recommendedTarget ? metadata.targets[recommendedTarget] : null

  versionPill.textContent = `${content.versionPrefix}: ${metadata.name}${metadata.prerelease ? ` · ${content.prereleaseLabel}` : ''}`
  recommendedTitle.textContent = content.primaryCtaLabel

  if (recommendedEntry && recommendedTarget) {
    recommendedCopy.textContent = `${labels[recommendedTarget]} · ${recommendedEntry.fileName}`
    primaryDownloadRow.innerHTML = `
      <a class="button-link primary" href="${recommendedEntry.url}">${content.primaryCtaLabel}</a>
    `
    recommendedActions.innerHTML = `
      <a class="button-link primary" href="${recommendedEntry.url}">${content.primaryCtaLabel}</a>
      <a class="button-link secondary" href="${releasesPageUrl()}" target="_blank" rel="noreferrer">GitHub Releases</a>
    `
  } else {
    recommendedCopy.textContent = content.fallbackBody
    primaryDownloadRow.innerHTML = `
      <a class="button-link primary" href="${releasesPageUrl()}" target="_blank" rel="noreferrer">${content.fallbackCta}</a>
    `
    recommendedActions.innerHTML = `
      <a class="button-link primary" href="${releasesPageUrl()}" target="_blank" rel="noreferrer">${content.fallbackCta}</a>
    `
  }

  renderManualTargets(locale, metadata, recommendedTarget)
}

const route = resolveRoute(page)
const content = siteContent[route.locale]

document.documentElement.lang = content.languageCode
app.innerHTML = renderShell(route, content, renderPageBody(route, content))

initializeTheme(content)
initializeNavToggle()
initializeStorytelling()
if (route.page === 'download') hydrateReleaseState(route.locale)
