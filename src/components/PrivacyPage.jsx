import React from 'react';
import {t} from '../i18n/index.js';
import {privacyController,privacyEmail,privacyHosting,privacyRegion} from '../privacy.js';

export default function PrivacyPage(){
  const hosting=privacyHosting();
  return <main className="page planner-page privacy-page">
    <div className="lab eyebrow">{t('privacy.eyebrow')}</div>
    <h1>{t('privacy.title')}</h1>
    <p className="description">{t('privacy.intro')}</p>
    <div className="form privacy-sections">
      <fieldset className="privacy-section"><legend>{t('privacy.dataSection')}</legend>
        <p>{t('privacy.data')}</p>
        <p>{t('privacy.sharing')}</p>
        <p>{t('privacy.anonymous')}</p>
        <p>{t('privacy.recovery')}</p>
        <p>{t('privacy.purpose')}</p>
      </fieldset>
      <fieldset className="privacy-section"><legend>{t('privacy.storageSection')}</legend>
        <p>{t('privacy.storageIntro')}</p>
        <dl className="privacy-details">
          <div><dt>{t('privacy.sessionLabel')}</dt><dd>{t('privacy.session')}</dd></div>
          <div><dt>{t('privacy.draftLabel')}</dt><dd>{t('privacy.draft')}</dd></div>
          <div><dt>{t('privacy.preferenceLabel')}</dt><dd>{t('privacy.preferences')}</dd></div>
          <div><dt>{t('privacy.cacheLabel')}</dt><dd>{t('privacy.cache')}</dd></div>
        </dl>
      </fieldset>
      <fieldset className="privacy-section"><legend>{t('privacy.providersSection')}</legend>
        <dl className="privacy-details">
          <div><dt>{t('privacy.databaseLabel')}</dt><dd>{t('privacy.database')}{privacyRegion&&<p>{t('privacy.region',{region:privacyRegion})}</p>}</dd></div>
          <div><dt>{hosting||t('privacy.hostingLabel')}</dt><dd>{t('privacy.hosting')}</dd></div>
          <div><dt>{t('privacy.retentionLabel')}</dt><dd>{t('privacy.retention')}</dd></div>
          <div><dt>{t('privacy.statisticsLabel')}</dt><dd>{t('privacy.statistics')}</dd></div>
        </dl>
      </fieldset>
      <fieldset className="privacy-section"><legend>{t('privacy.controlSection')}</legend>
        <p>{t('privacy.export')}</p>
        <p>{t('privacy.clearDraft')}</p>
        <p>{t('privacy.clearStorage')}</p>
        <p>{t('privacy.clearEffect')}</p>
        <p>{t('privacy.rights')}</p>
        <dl className="privacy-details privacy-contact">
          <div><dt>{t('privacy.controllerLabel')}</dt><dd>{privacyController||t('privacy.controllerPending')}</dd></div>
          <div><dt>{t('privacy.contactLabel')}</dt><dd>{privacyEmail?<a href={'mailto:'+privacyEmail}>{privacyEmail}</a>:t('privacy.contactPending')}</dd></div>
        </dl>
        <p>{t('privacy.complaint')} <a href="https://www.gegevensbeschermingsautoriteit.be/burger/acties/klacht-indienen">{t('privacy.authority')}</a>.</p>
      </fieldset>
    </div>
  </main>;
}
