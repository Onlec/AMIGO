import { t } from '../i18n/index.js';
import React, { useEffect, useRef } from 'react';
import ThemeToggle from './ThemeToggle.jsx';
import LanguageSelect from './LanguageSelect.jsx';
import { initializeHome } from '../home/initialize.js';
import { HOME_CATEGORIES } from '../home/catalog.js';

// The animated tool index keeps its existing DOM-based renderer.
export default function HomePage() {
  const containerRef = useRef(null);

  useEffect(() => initializeHome(containerRef.current), []);

  return (
    <div ref={containerRef} className="home-page">
      <header className="top">
        <div className="wrap">
          <a className="logo" href="#home">
            AMIGO
          </a>
          <nav aria-label={t('nav.main')}>
            <a href="#home">{t('nav.index')}</a>
            <a href="#alle-tools">{t('nav.allTools')}</a>
            <LanguageSelect />
            <ThemeToggle />
          </nav>
        </div>
      </header>

      <div id="home">
        <main className="wrap">
          <section className="hero" aria-label={t('home.start')}>
            <div className="intro">
              <div className="lab eyebrow">{t('home.eyebrow')}</div>
              <h1>{t('home.tagline')}</h1>
              <p>{t('home.intro')}</p>
            </div>
            <div className="home-tool-index">
              <nav className="home-categories" aria-label={t('home.categories')}>
                <button type="button" id="show-all-tools" aria-controls="alle-tools" aria-expanded="false">{t('nav.allTools')}</button>
                {HOME_CATEGORIES.map(category => (
                  <button type="button" key={category} data-home-category={category} aria-pressed="false">{t(`home.indexCategory.${category}`)}</button>
                ))}
              </nav>
              <div className="home-tool-preview">
                <div className="frame">
                  <div className="bar">
                    <span className="lab">{t('nav.index')}</span>
                    <span className="lab" id="rn">
                      00 / 00
                    </span>
                  </div>
                  <div className="home-rotary-stage">
                  <svg
                    id="sv"
                    viewBox="0 50 360 220"
                    tabIndex={0}
                    role="listbox"
                    aria-label={t('home.indexHelp')}
                  />
                  </div>
                  <div className="ctl">
                    <button type="button" id="pv">{t('home.previous')}</button>
                    <button type="button" id="nx">{t('home.next')}</button>
                  </div>
                </div>
                <div className="now">
                  <div className="row">
                    <b id="rb">01</b>
                    <h2 id="rt" />
                  </div>
                  <p id="rd" />
                  <button className="go" type="button" id="open">{t('home.openTool')}</button>
                </div>
              <details className="home-directory" id="alle-tools">
                <summary>{t('nav.allTools')}</summary>
                <div className="home-directory__body">
                <p className="home-directory__note">{t('home.collectionPreview')}</p>
                <div id="grid" />
                </div>
              </details>
              </div>
            </div>
          </section>
          <section className="home-principles" aria-labelledby="home-principles-title">
            <h2 id="home-principles-title">{t('home.principles')}</h2>
            <div className="home-principles__grid">
              {['link', 'account', 'overview'].map(principle => (
                <div key={principle}>
                  <h3>{t(`home.principles.${principle}.title`)}</h3>
                  <p>{t(`home.principles.${principle}.description`)}</p>
                </div>
              ))}
            </div>
          </section>
        </main>
      </div>
      <div id="tool" hidden />
      <p id="live" aria-live="polite" style={{ position: 'absolute', left: '-9999px' }} />
    </div>
  );
}
