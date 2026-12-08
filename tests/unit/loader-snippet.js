import { expect } from 'chai';
import fs from 'fs';
import path from 'path';
import { JSDOM } from 'jsdom';

const SNIPPET_SOURCE = fs.readFileSync(
  path.resolve(__dirname, `../../src/loaders/mixpanel-jslib-snippet.js`),
  `utf8`
);
const DEFAULT_LIB_URL = `https://cdn.mxpnl.com/libs/mixpanel-2-latest.min.js`;
const CUSTOM_LIB_URL = `https://assets.customer.example.com/mixpanel.js`;
const CLOBBERING_LINK = `<a id="MIXPANEL_CUSTOM_LIB_URL" href="https://attacker.example/evil.js">x</a>`;

function runSnippet({bodyHtml = ``, setupScript = ``} = {}) {
  const dom = new JSDOM(
    `<!DOCTYPE html><html><head><script></script></head><body>${bodyHtml}</body></html>`,
    {url: `https://customer.example.com/page`, runScripts: `outside-only`}
  );
  if (setupScript) {
    dom.window.eval(setupScript);
  }
  dom.window.eval(SNIPPET_SOURCE);
  const libScript = dom.window.document.getElementsByTagName(`script`)[0];
  return {window: dom.window, libScriptSrc: libScript.src};
}

describe(`jslib snippet`, function() {
  it(`loads MIXPANEL_CUSTOM_LIB_URL when script sets it to a string`, function() {
    const {libScriptSrc} = runSnippet({
      setupScript: `window.MIXPANEL_CUSTOM_LIB_URL = '${CUSTOM_LIB_URL}';`,
    });
    expect(libScriptSrc).to.equal(CUSTOM_LIB_URL);
  });

  it(`loads the CDN library when a link element has id MIXPANEL_CUSTOM_LIB_URL`, function() {
    const {window, libScriptSrc} = runSnippet({bodyHtml: CLOBBERING_LINK});
    expect(window.MIXPANEL_CUSTOM_LIB_URL).to.be.an.instanceof(window.HTMLAnchorElement);
    expect(libScriptSrc).to.equal(DEFAULT_LIB_URL);
  });

  it(`loads the CDN library when several elements share id MIXPANEL_CUSTOM_LIB_URL`, function() {
    const {window, libScriptSrc} = runSnippet({bodyHtml: CLOBBERING_LINK + CLOBBERING_LINK});
    expect(window.MIXPANEL_CUSTOM_LIB_URL).to.be.an.instanceof(window.HTMLCollection);
    expect(libScriptSrc).to.equal(DEFAULT_LIB_URL);
  });
});
