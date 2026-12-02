import { t } from '../i18n/index.js';
import React, { useEffect, useRef } from 'react';
import ThemeToggle from './ThemeToggle.jsx';
import LanguageSelect from './LanguageSelect.jsx';
import { initializeHome } from '../home/initialize.js';
import { HOME_TOOLS } from '../home/catalog.js';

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
              <div className="home-tool-preview">
                <section className="home-index-panel" aria-label={t('home.chooseTool')}>
                  <div className="bar">
                    <span className="lab">{t('home.chooseTool')}</span>
                    <span className="lab" id="rn">
                      00 / 00
                    </span>
                  </div>
                  <div className="home-index-body">
                    <div className="frame">
                      <div className="home-rotary-stage">
                        <svg
                          id="sv"
                          viewBox="0 50 360 220"
                          tabIndex={0}
                          role="listbox"
                          aria-label={t('home.indexHelp')}
                        />
                      </div>
                    </div>
                    <div className="home-selection-dock">
                      <div className="ctl">
                        <button type="button" id="pv" aria-label={t('home.previous')}>
                          <span className="home-control-label">{t('home.previous')}</span>
                          <span className="home-control-icon" aria-hidden="true">‹</span>
                        </button>
                        <button type="button" className="home-tool-start" id="open" aria-describedby="rd">
                          <span className="home-start-desktop">{t('home.startAction')}</span>
                          <span className="home-start-mobile">{t('home.openAction')}</span>
                        </button>
                        <button type="button" id="nx" aria-label={t('home.next')}>
                          <span className="home-control-label">{t('home.next')}</span>
                          <span className="home-control-icon" aria-hidden="true">›</span>
                        </button>
                      </div>
                      <section className="home-chosen" aria-labelledby="selected-tool-name">
                        <div className="home-chosen-title">
                          <span id="selected-tool-number" aria-hidden="true" />
                          <h2 id="selected-tool-name" />
                        </div>
                        <div className="home-chosen-description">
                          <p id="rd" />
                          <div className="home-chosen-description__measure" aria-hidden="true">
                            {HOME_TOOLS.map(tool => <p key={tool.id}>{t(tool.description)}</p>)}
                          </div>
                        </div>
                      </section>
                    </div>
                    <nav className="home-directory" id="alle-tools" aria-label={t('nav.allTools')}>
                      <div className="home-directory__body">
                        <div id="grid" role="list" />
                      </div>
                    </nav>
                  </div>
                </section>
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
