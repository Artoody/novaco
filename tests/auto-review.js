'use strict';
// Forms show a summary before the final submit. Walkthroughs that are not about the summary confirm it at once,
// through the same button a person presses.
const {chromium} = require('playwright');
const confirmReview = () => new MutationObserver(() => document.querySelector('dialog.sheet[open] [data-ok]')?.click())
  .observe(document, {childList: true, subtree: true});
const launch = chromium.launch.bind(chromium);
chromium.launch = async options => {
  const browser = await launch(options), context = browser.newContext.bind(browser);
  browser.newContext = async settings => {
    const made = await context(settings);
    await made.addInitScript(confirmReview);
    return made;
  };
  browser.newPage = async settings => {
    const made = await browser.newContext(settings), page = await made.newPage();
    page.once('close', () => made.close().catch(() => {}));
    return page;
  };
  return browser;
};
